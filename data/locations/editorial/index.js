'use strict';

const fs = require('fs');
const path = require('path');

const files = ['batch-a.js', 'batch-b.js', 'batch-c.js', 'batch-d.js', 'batch-e.js'];
const combined = {};

for (const f of files) {
  const fullPath = path.join(__dirname, f);
  if (fs.existsSync(fullPath)) {
    Object.assign(combined, require(fullPath));
  }
}

module.exports = combined;
