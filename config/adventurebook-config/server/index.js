import { createAdventureBookApi } from './app.js';

const port = Number(process.env.PORT || 3001);
const server = createAdventureBookApi();

server.listen(port, '0.0.0.0', () => {
  console.log(`Adventure Book API listening on port ${port}`);
});
