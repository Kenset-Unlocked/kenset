# Contributing to the Kenset archive

Documentation corrections, accessibility improvements and reproducible fixes to the previous website are welcome. Open an issue describing the affected page, the steps you followed and the result you expected.

1. Fork the repository and create a branch for your change.
2. Run `python scripts/server.py` from the repository root and open `http://localhost:8080`. Use synthetic records and your own test services for integration work.
3. Exercise the affected route on desktop and mobile widths. Restore `web/maintenance.json` to its checked-in state after testing.
4. Open a pull request describing the change and your checks. Include a screenshot for a visible change.

Keep student records, private course files, generated manifests, webhook URLs and credentials out of commits, screenshots and issue reports. If you encounter a credential, contact the maintainer privately through the contact information on their GitHub profile.

Please follow the [Kenset-Unlocked code of conduct](https://github.com/Kenset-Unlocked/.github/blob/main/CODE_OF_CONDUCT.md), which also explains how to report a concern privately.
