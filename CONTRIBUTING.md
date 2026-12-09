# Contributing to Psi

Psi is open-source under the MIT Licence. Contributions improving mathematical rigor, test coverage, accessibility, educational clarity, or performance are welcome.

## Development Workflow

1. Install dependencies: `npm install`
2. Start local dev server: `npm run dev`
3. Run tests and typechecking before opening a pull request:
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```

## Standards

- Keep quantum math in `src/engine/` pure, deterministic, and independent of React/DOM APIs.
- Document any qubit-ordering or noise-parameter assumptions explicitly.
- Add Vitest unit tests in `src/engine/__tests__/` for every new gate, noise channel, or parser feature.
- Preserve the warm charcoal and ivory visual language (`#141413` / `#F1E9D8`) and support `prefers-reduced-motion`.
