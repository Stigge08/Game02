# Official maps

This folder is the server's curated official-map catalog. Put normal **Map Editor JSON exports** here; no conversion step or special export format is needed.

1. Copy, replace, or remove a `.json` file in this folder. To update the same map, replace its old export instead of keeping two files with the same editor map ID.
2. Restart the game server, then reload Deploy. A client rebuild is not needed for map-file changes. Maps can use assets that already ship with the game; adding a new asset still requires the normal asset pipeline.
3. Pick the map under **Official Maps** in a compatible mode. The server skips invalid files and prints the filename and reason. If exports share an ID, the first valid file in filename order is used.

[Base03](base03.json) is the first pilot. It appears in Training Range and Base Destruction, not Checkpoint (it has no capture objective). Removing the pilot does not remove any of the built-in arenas.

Folder maps and browser imports use the same runtime rules, but are separate selections and rooms, even for the same export. Browser imports cannot add to this catalog. Each official room uses the server's validated map revision for that session.
