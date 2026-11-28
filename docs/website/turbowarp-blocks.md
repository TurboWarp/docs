---
slug: /blocks
---

# TurboWarp Blocks

The called "TurboWarp Blocks" has a few new blocks in it. The name and composition of this extension predates the custom extension system by a couple years, which is why it's a bit unusual.

## is compiled? and is TurboWarp? {#is-compiled}

```scratch
<is compiled? :: custom-arg>
```

See https://scratch.mit.edu/projects/414716080/

This is the only block in this list that is "compatible" with Scratch since it's actually just an argument reporter.

## last key pressed {#last-key-pressed}

```scratch
(last key pressed :: #ff4c4c)
```

It tells you the last key that was pressed. It's intended to be used something like this:

```scratch
when [any v] key pressed
do something with (last key pressed :: #ff4c4c) :: custom
```

## mouse button down? {#mouse-button-down}

```scratch
<[(0) primary v] mouse button down? :: #ff4c4c>
```

It's like "mouse down?" but lets you check each individual button. Keep in mind that due to how Scratch interprets mouse input, it's possible for a block like "is primary mouse button down?" to report true while the standard "mouse down?" reports false.

 * (0) primary is usually left click
 * (1) middle is usually scroll wheel
 * (2) secondary is usually right click (running this block once will disable right click on the stage)
