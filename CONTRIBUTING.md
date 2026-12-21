# Contributing to Seg2Sim

Start with the [demo](https://h0neyp0t-466.github.io/seg2sim/) and try dropping the mug onto the book. A reproducible scene makes a much better bug report than a description of a collision that looked wrong.

## Propose a change

- [Report a bug](https://github.com/H0NEYP0T-466/seg2sim/issues/new?template=bug_report.yml) with the scene, selected geometry, prompt and exact sequence of controls. Include your browser and OS. Use synthetic fixtures when possible.
- [Suggest a feature](https://github.com/H0NEYP0T-466/seg2sim/issues/new?template=feature_request.yml) with an example workflow, alternatives and a way to check the result.
- Follow the [security policy](SECURITY.md) for sensitive reports and the [code of conduct](CODE_OF_CONDUCT.md) in all project spaces.

## Work locally

Fork the repository. Replace YOUR-USERNAME with your GitHub handle.

```sh
git clone https://github.com/YOUR-USERNAME/seg2sim.git
cd seg2sim
git switch -c fix/mug-contact
make install
make start
```

For a smaller installation, follow the [local guide](docs/guide.md#run-locally). Stop the running services with Ctrl+C before browser tests so Playwright can start its own.

## Style and testing

Use Ruff for Python and Prettier for TypeScript and CSS. Run checks on the files you changed. Keep TypeScript strict and update the API types with `cd frontend && npm run types` against a running local API after schema changes.

```sh
(cd backend && .venv/bin/ruff check app tests)
(cd frontend && npx prettier --check src)
make test
make build
(cd frontend && npx playwright install chromium && npm run e2e)
```

Add a regression test for a bug. Check geometry against the masks, especially off-center rotation, disconnected regions and transparent holes. For a UI change, include a before-and-after screenshot or recording. Document optional model or simulated-camera tests using the [verification log](docs/verification.md). Full experiment runs replace recorded results, so keep new measurements separate unless the study itself is changing.

## Check the hosted build

```sh
cd frontend
npm run hand-model
npm run build:pages
npx vite preview --base /seg2sim/
```

Open the printed URL with the `/seg2sim/` suffix. Test drag, reset, example selection, reference labels and GLB export without an API. The [deployment workflow](.github/workflows/pages.yml) publishes the frontend artifact from master. Keep local scenes, API credentials, checkpoints and personal recordings out of commits.

## Send a pull request

Push your branch with `git push -u origin HEAD`. Open a pull request against `master`, link the issue, state the test environment and commands, and explain any API or behavior changes. Update the relevant guide and mention anything left untested.
