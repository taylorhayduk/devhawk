// The emulators crash on older Node with an unhelpful error, so say it plainly.
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 15)) {
  console.error(`Node ${process.version} is too old. Run: nvm use`);
  process.exit(1);
}
