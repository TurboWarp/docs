---
slug: /farbling
hide_table_of_contents: true
---

# Farbling

Many browsers employ a technique known as [farbling](https://jshelter.org/farbling/) to improve privacy. This improves privacy, but causes issues for many sites including Scratch and TurboWarp.

There are many web APIs that behave differently depending on factors such as the specific GPU your computer has. For example, the way it draws circles on a canvas might have subtly different antialiasing on one GPU than another. Websites can detect subtle differences like this to create a [fingerprint](https://developer.mozilla.org/en-US/docs/Glossary/Fingerprinting) that tracks you around the internet.

Farbling prevents this by intentionally adding random noise into the data visible to websites. For example, the browser might slightly alter parts of the circle's colors before the website can view it. Done well, it becomes much harder to build up cross-site fingerprints.

Unfortunately, this causes problems for apps like TurboWarp and Scratch. For example, if you draw a circle in a costume and then convert it to a bitmap, we ask your browser to draw the circle onto a canvas, then read its pixels. This is the same code path that trackers use, so it's affected by the farbling. That means that the image that gets saved into your project is not a faithful conversion, but has random noise added to it. This noise can cause your costumes to appear corrupted, especially after several iterations of farbling.

TurboWarp contains no trackers and does not use fingerprinting. We are a small open source project that makes no money; we have no reason to want to fingerprint you. If you use an adblocker that shows you how many requests it blocked, you will see it block zero requests on TurboWarp because, again, we don't track you. See our privacy policy for more information: https://turbowarp.org/privacy.html

You should disable farbling for TurboWarp to prevent issues. You can (and should) leave it on for websites by default - you just need to turn it off for this particular site. The specific steps to do that vary for each browser, but here's the common ones.

If you can't change browser settings, use [TurboWarp Desktop](https://desktop.turbowarp.org/) instead.

## Firefox

1. Open the TurboWarp editor.
2. If you see a prompt to "Allow turbowarp.org to use your HTML5 canvas image data", click allow.
3. If you did not see the prompt, open the costume editor then there will be an image icon on the left side of the URL bar. Click it to manually open the prompt.
4. Refresh.

## Brave

1. Open the TurboWarp editor.
2. In the URL bar, click the lion icon on the right side of the address bar.
3. Disable shields for this website.
4. Refresh.

## Helium

1. Open the TurboWarp editor.
2. In the URL bar, click the settings icon on the left.
3. Click fingerprinting protection.
4. Click the toggle to disable fingerprinting protection for this site.
