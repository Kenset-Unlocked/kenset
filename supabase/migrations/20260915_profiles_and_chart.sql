-- ====================================================================
-- Kenset Migration: User Profiles & Community Graduation Year Chart
-- ====================================================================

-- 1. Create public.profiles table
create table if not exists public.profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    full_name text,
    admission_batch integer not null,
    program_type text not null check (program_type in ('BTech', 'PG / MTech')),
    graduation_year integer not null,
    created_at timestamptz default now(),
    updated_at timestamptz default now()
);

-- 2. Server-side validation trigger for graduation_year calculation
-- BTech: graduation_year = admission_batch + 4
-- PG / MTech: graduation_year = admission_batch + 2
create or replace function public.check_profile_graduation_year()
returns trigger as $$
begin
    if NEW.program_type = 'BTech' then
        NEW.graduation_year := NEW.admission_batch + 4;
    elsif NEW.program_type = 'PG / MTech' then
        NEW.graduation_year := NEW.admission_batch + 2;
    else
        raise exception 'Invalid program_type. Must be BTech or PG / MTech';
    end if;
    NEW.updated_at := now();
    return NEW;
end;
$$ language plpgsql security definer;

-- Drop existing trigger if present and recreate
drop trigger if exists enforce_profile_graduation_year on public.profiles;
create trigger enforce_profile_graduation_year
before insert or update on public.profiles
for each row execute function public.check_profile_graduation_year();

-- 3. Row Level Security (RLS) on public.profiles
alter table public.profiles enable row level security;

-- Drop existing policies if present
drop policy if exists "Users can view own profile" on public.profiles;
drop policy if exists "Allow reading profiles for community stats" on public.profiles;
drop policy if exists "Users can insert own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

-- RLS: Allow users to view profiles (for graduation year aggregate) & insert/update own profile
create policy "Allow reading profiles for community stats" on public.profiles
    for select using (true);

create policy "Users can insert own profile" on public.profiles
    for insert with check (auth.uid() = user_id);

create policy "Users can update own profile" on public.profiles
    for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4. Aggregate Graduation Year RPC Function for Community Bar Chart
-- Returns aggregated counts across public.profiles and auth.users without exposing user IDs/emails.
create or replace function public.get_graduation_year_counts()
returns table (
    graduation_year integer,
    user_count bigint,
    student_count bigint
)
language sql
security definer
set search_path = public, auth
as $$
    with combined_years as (
        -- 1. Years from public.profiles table
        select graduation_year::integer as yr
        from public.profiles
        where graduation_year is not null

        union all

        -- 2. Years from auth.users (for registered users not yet in public.profiles)
        select 
            case 
                when (raw_user_meta_data->>'graduation_year') ~ '^\d+$' 
                    then (raw_user_meta_data->>'graduation_year')::integer
                when (raw_user_meta_data->>'passing_year') ~ '^\d+$' 
                    then (raw_user_meta_data->>'passing_year')::integer
                when email ~ '\.[0-9]{2}[1-9][a-zA-Z]{2}[0-9]{3}@nitk\.edu\.in$'
                    then 2000 + (substring(email from '\.([0-9]{2})[1-9][a-zA-Z]{2}[0-9]{3}@nitk\.edu\.in$'))::integer + 4
                else null
            end as yr
        from auth.users
        where id not in (select user_id from public.profiles where user_id is not null)
    )
    select 
        yr as graduation_year, 
        count(*)::bigint as user_count, 
        count(*)::bigint as student_count
    from combined_years
    where yr is not null and yr >= 2020 and yr <= 2035
    group by yr
    order by yr asc;
$$;

-- Grant execution to authenticated and anon users for community snapshot
revoke execute on function public.get_graduation_year_counts() from public, anon;
grant execute on function public.get_graduation_year_counts() to authenticated, anon;
