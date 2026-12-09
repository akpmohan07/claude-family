import { wireBackground } from '../src/background.js';

export default defineBackground(() => {
  wireBackground(chrome);
});
