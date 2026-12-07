const path = require('node:path');
const config = require('../webpack.config.js');

module.exports = {
  ...config,
  entry: './preview/index.js',
  output: { path: path.join(__dirname, '.build'), filename: 'calendar.js' },
};
