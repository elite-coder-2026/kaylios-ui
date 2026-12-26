# Prompt 4: Resumable multi-file uploader

Build a production-grade `FileUploader` component in React and TypeScript with chunked, resumable uploads.

## Project rules

- TypeScript strict mode. No `any`, no `@ts-ignore`, no non-null assertions used to silence the compiler.
- styled-components, imported as `import * as S from './FileUploader.styles'`, with `$`-prefixed transient props. No Tailwind.
- Per-component folder: `FileUploader.tsx`, `FileUploader.styles.ts`, `FileUploader.types.ts`, `FileUploader.test.tsx`, `index.ts`. Put the upload engine in its own files with no React imports.
- Wrap the uploader and each file row in a card with padding, border and border-radius.
- No native `<select>` elements.
- Async functions are arrow functions.
- No TanStack packages and no upload library.

## API

The component never knows about URLs. It takes a `transport`:

- `createUpload(file, signal): Promise<{ uploadId: string; chunkSize: number }>`
- `listParts(uploadId, signal): Promise<{ partNumber: number; etag: string }[]>`
- `uploadPart({ uploadId, partNumber, blob, signal, onProgress }): Promise<{ etag: string }>`
- `completeUpload(uploadId, parts, signal): Promise<{ fileId: string }>`
- `abortUpload(uploadId): Promise<void>`

Other props: `accept`, `maxFileSize`, `maxFiles`, `fileConcurrency` (default 2), `partConcurrency` (default 3), `maxRetries` (default 4), `onComplete`, `onError`.

## Behavior

1. Model each file as an explicit state machine: `queued`, `starting`, `uploading`, `paused`, `completing`, `done`, `failed`, `canceled`. Illegal transitions are ignored and logged in development.
2. Slice files with `Blob.slice`. Never read a whole file into memory.
3. Retry network errors, 408, 429 and 5xx with exponential backoff and jitter, and honor `Retry-After`. Do not retry other 4xx responses.
4. Pause aborts in-flight parts. Resume calls `listParts` and sends only what is missing.
5. Pause automatically when offline and resume when online, without resuming files the user paused.
6. Persist the upload ID and a file fingerprint (name, size, last modified) in IndexedDB. After a reload, ask the user to reselect the file, then resume it.
7. Progress counts confirmed bytes plus in-flight bytes and never goes backward on screen.
8. Show speed and time remaining from a moving average, and hide them until there is enough data.
9. Accept files by picker, drag and drop, and paste. Support dropped folders where the browser allows it.
10. Check type, size and count before queuing, with a specific message per rejected file.
11. Canceling aborts requests and calls `abortUpload`.

Client-side checks are for convenience only. State in the component docs that the server must validate every file.

## Accessibility

- The drop zone has a real button that opens the picker.
- Each file has a labelled progress bar with `aria-valuenow`.
- Announce start, completion and failure, not every progress tick.
- Pause, resume, retry and cancel buttons include the file name in their labels.
- When a row is removed, move focus to a sensible neighbor.

## Edge cases to handle

- Zero-byte files.
- The same file added twice.
- Exact multiples of the chunk size.
- A saved upload that the server no longer knows about: start again.
- IndexedDB unavailable: continue without resume after reload.
- Unmounting mid-upload: abort requests and keep saved state.

## Tests

Use Vitest, React Testing Library and user-event, with a scriptable fake transport and fake timers. Cover:

- Every legal state transition and a sample of illegal ones.
- Both concurrency limits are never exceeded.
- Retry timing, `Retry-After` and non-retryable errors.
- Resume sends only missing parts.
- Chunk math for zero-byte, exact-multiple and remainder sizes.
- User pause surviving an offline and online cycle.

## Done when

- `tsc --noEmit`, the linter and all tests pass. Run them and show the output.
- A demo page uses the fake transport with controls for latency, failure rate and offline mode.
- There are no TODOs, stubs or placeholder branches.
- Report anything you could not verify, such as a real storage backend, as unverified.
