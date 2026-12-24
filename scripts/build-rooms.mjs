// Builds the organ rooms' models (the heart has its own script): public/atlas/male/rooms/<room>.glb and .json.
for(const room of ['eye','ear','kidney','lungs'])await import(`./rooms/${room}.mjs`);
