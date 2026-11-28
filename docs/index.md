---
title: Home
---

# The TurboWarp open source project

The TurboWarp open source project is a community of volunteers that want to push the Scratch platform to its limits. We develop and maintain several things used widely throughout the Scratch community. Even if you don't use TurboWarp directly, if you use Scratch in any form (including any other mod), you are directly benefiting from work we've done.

---

[TurboWarp](https://turbowarp.org/) is our fork of Scratch. We added dark mode, integrated a bunch of optional addons to enhance usability, added a compiler, and improved performance across the entire dependency stack. It is a hard fork of Scratch.

[TurboWarp Desktop](https://desktop.turbowarp.org/) allows using TurboWarp as a desktop application for Windows, macOS, and Linux. It has a focus on wide platform support, such as old versions of various operating systems, and security. It's one download that gives anyone a fully-integrated programming language, game engine (or anything engine), and tools to distribute that work outside of the editor.

[TurboWarp Extensions](https://extensions.turbowarp.org/) is the official source of extensions maintained by the project itself, extending the capabilities of the Scratch platforms in various ways. These show up in the editor directly. Substantial effort is put into maintaining compatibility and ensuring a Scratch-like security model.

[TurboWarp Packager](https://packager.turbowarp.org/) converts projects created in TurboWarp (or Scratch) into HTML files or applications for Windows, macOS, or Linux. These files are fully self-contained and can be distributed onto any game distribution website. We also maintain a reference [unpackager](https://turbowarp.github.io/unpackager/) to support recovery. The packager also has a companion app, [Packager Extras](https://github.com/TurboWarp/packager-extras), that implements a few more Windows convenience features.

[Scaffolding](https://github.com/TurboWarp/scaffolding) spun out of the packager as a single library to integrate a Scratch project runner into any other website, without having to deal with a lot of the tight dependency integration.

[types](https://github.com/TurboWarp/types) and [types-tw](https://github.com/TurboWarp/types-tw) contain type definitions for the Scratch and TurboWarp runtimes, which are themselves written in untyped JavaScript. We use these defintions to improve developer experience and catch bugs in extensions, for example.

[clouddata.turbowarp.org](https://github.com/TurboWarp/cloud-server) is the largest public cloud variable server not operated by the Scratch Foundation. Concurrent connections vary between 1000-2000 throughout the day. Our lenient bot policy and [reference library](https://github.com/TurboWarp/mist) (most users use third-party extensions) allows for a lot of unique ideas.

[trampoline.turbowarp.org](https://github.com/turbowarp/trampoline) is our caching proxy for the Scratch API so that TurboWarp, and other websites, can interact with Scratch despite the official Scratch API not allowing direct access from third-party websites.

[windchimes.turbowarp.org](https://github.com/TurboWarp/windchimes) is our view counting service. We think it's one of the largest datasets of Scratch view activity outside of internal Scratch records. It's anonymous by design.

[forkphorus](https://forkphorus.github.io/) is the predecessor to TurboWarp. It's forked from on an older runtime (phosphorus) and its compiler generates slower scripts. It still has some interesting properties regarding memory usage that justifies keeping it alive; a handful of projects that run out of memory in Scratch or TurboWarp can run in forkphorus on a Raspberry Pi due to different tradeoffs it makes.

[sb3fix](https://turbowarp.github.io/sb3fix/) is a tiny library that fixes a variety of known corruption bugs across the Scratch ecosystem. TurboWarp automatically uses it for all imported projects if an error occurs on the first attempt.

[sb-downloader](https://forkphorus.github.io/sb-downloader/) is a library for downloading projects from Scratch, accounting for the many possible Scratch versions and version-specific quirks. We use it in the TurboWarp Packager and forkphorus packager.

We have done security research and informal audits for many projects in the Scratch community and its dependencies. This included a [critical Scratch security issue](https://muffin.ink/blog/scratch-vulnerability-disclosure/) due to a [paper.js XSS](https://muffin.ink/blog/paperjs-xss/). We also uncovered and fixed an account takeover vulnerability in a popular Scratch browser extension, malicious code in another extension, and reported more than 100 security vulnerabilities in other mods and custom extensions. Our own security practices are [not perfect](https://github.com/TurboWarp/desktop/security/advisories/GHSA-wg4p-vj7h-q82q) - nothing is - but we take it seriously including the operation of [our own bug bounty program](https://github.com/TurboWarp/.github/blob/master/SECURITY.md).

This documentation website is [open source](https://github.com/turbowarp/docs) (of course). If you find a problem, you can go and fix it.
