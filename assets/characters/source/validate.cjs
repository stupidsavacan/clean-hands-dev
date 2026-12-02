const fs = require('node:fs');
const path = require('node:path');
const validator = require(process.env.GLTF_VALIDATOR_MODULE ??
  path.resolve(__dirname, '../../../../../work/gltf-validator'));

async function main(ids) {
  if (!ids.length || ids.some(id => !/^[a-z][a-z0-9_]*$/.test(id))) {
    throw new Error('Pass one or more character model IDs');
  }
  for (const id of ids) {
    const file = path.join(__dirname, '..', 'models', id, id + '.glb');
    const bytes = fs.readFileSync(file);
    const result = await validator.validateBytes(bytes, {uri: id + '.glb'});
    const {numErrors, numWarnings, messages} = result.issues;
    console.log(id, 'errors', numErrors, 'warnings', numWarnings);
    if (numErrors || numWarnings) {
      console.error(messages.filter(message => message.severity < 2));
      process.exitCode = 1;
    }
  }
}
main(process.argv.slice(2)).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
