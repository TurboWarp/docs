# TurboWarp Docs

https://docs.turbowarp.org/

This repository contains documentation for TurboWarp.

## Writing content

If you found a typo or have a suggestion to improve the pages, the easiest way to get it resolved is to post about it on the Scratch profile https://scratch.mit.edu/users/GarboMuffin/#comments or in GitHub issues https://github.com/TurboWarp/docs/issues/new. Alternatively, you can submit a pull request yourself containing a fix.

If you'd like to write a new page, we'd prefer that you ask us first before you spend much time writing.

## Local Development

Documentation is inside the `docs` folder, generally that is all you will have to touch.

To convert the markdown into a website, we have a custom static site generator also maintained in this repo in the `builder` folder.

```bash
npm ci
# For development -> open http://localhost:3000/
npm start
# For production -> see build folder
npm run build-production
```
