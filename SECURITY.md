# Security policy

## Report a vulnerability privately

Email [the maintainer](mailto:fezan1029@gmail.com?subject=Seg2Sim%20security%20report) at **fezan1029@gmail.com** with the subject **Seg2Sim security report**. Keep exploit details and sensitive files out of public issues and pull requests.

Include the affected commit or build, operating system, browser, steps to reproduce with a synthetic fixture, expected behavior and possible impact. Remove tokens, private photos, personal paths and identifying details from logs.

## Review and disclosure

The maintainer reviews reports against the current master branch, confirms receipt, attempts reproduction and discusses impact and remediation with the reporter. For confirmed issues, the aim is to coordinate a fix, regression coverage and disclosure. Mention whether you would like credit. Archived submission snapshots have no separate patch stream.

## Data boundaries

- The local FastAPI service has no authentication. Keep it bound to loopback. Scene IDs are identifiers, not access controls.
- Uploaded photos and derived assets persist under `data/`. Stop the API before cleaning up your own scenes.
- The Pages demo uses packaged sample assets. The optional hand tracker processes frames in a browser worker. Close camera access with **Stop camera**.
- Use the bundled downloaders to check model files. Only load custom checkpoints from sources you trust.
