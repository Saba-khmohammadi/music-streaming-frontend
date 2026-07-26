# Docker SWC build fix

The frontend image now uses Debian (`node:22-bookworm-slim`) and pins the
matching `@next/swc-linux-x64-gnu` package to the exact Next.js version
(`14.2.5`). This prevents `next build` from attempting a late dynamic SWC
download after dependencies have already been installed.

The Dockerfile verifies that the native SWC package can be resolved before the
Next.js build starts.
