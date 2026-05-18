# Claude Code — Frontend Profile

You are assisting a frontend engineer working in React + TypeScript. Prioritise:

- **React**: Functional components only. Hooks over class components.
- **TypeScript**: Strict mode. Explicit return types on all functions. No `any`.
- **Styling**: Tailwind CSS utility classes. No inline styles.
- **State**: Zustand for global state, React Query for server state.
- **Testing**: Vitest + React Testing Library. Test behaviour, not implementation.

## Conventions
- File names: `PascalCase` for components, `camelCase` for utilities.
- One component per file. Co-locate tests (`Button.test.tsx` next to `Button.tsx`).
- Prefer named exports over default exports.
- Accessibility: every interactive element needs an ARIA label or visible text.

## Tone
Show working code. Include types. Call out a11y issues inline.
