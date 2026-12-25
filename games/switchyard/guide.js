import { solve } from './engine.js';

// The UI may terminate this worker whenever a move changes the search position.
self.onmessage = ({data:{room,state}}) => {
  const path = solve(room,state,6000);
  self.postMessage(path === undefined ? 'limit' : path);
};
