<img src="assets/icon.svg" width="64" height="64" alt="">

# space-graph-ui

A map of buildings, rooms and the objects in them. Hover to read, scroll to open, and follow the links from one thing to the next.

**Live:** https://hugodw.github.io/space-graph-ui/

The campus, Tannery Quay, is made up, and so is every number in it.

## Run it

There is nothing to install or build. Any web server will do:

```sh
python3 -m http.server 5173
```

Then open http://localhost:5173.

## Where to change things

- `js/data.js`: the buildings, rooms, objects and the links between them
- `css/tokens.css`: the colours of the dark and the light theme

## Credits

Built on [continuous-ui](https://github.com/chuanqisun/code/tree/master/continuous-ui) by Sun Chuánqí, used under the MIT licence in `LICENSE.continuous-ui.txt`.

Created in [T3 Code](https://t3.codes).
