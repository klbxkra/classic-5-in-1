import { search } from './search.js';

self.onmessage = ({ data }) => self.postMessage(search(data));
