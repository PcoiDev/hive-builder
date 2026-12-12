# Presets

Every `.json` file in this folder shows up in the Presets tab.

To add one:

1. Build the hive on the site and click **Export**.
2. Add these fields at the top of the file:

   ```json
   {
     "name": "Blue Hive",
     "author": "Someone",
     "authorUrl": "https://github.com/someone",
     "description": "A short line about the hive.",
     ...
   }
   ```

   `name` and `author` are required; `authorUrl` and `description` are
   optional.
3. Save it here under a short file name, like `blue-hive.json`.

Only the hive and its slot count are loaded: the account (tool, accessories,
amulets) in the file is ignored, so a preset never replaces the visitor's own.
