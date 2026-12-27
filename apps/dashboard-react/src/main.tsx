import '@m-control/contracts/css/barlow.css';
import '@m-control/contracts/css/strip.css';
import '@m-control/contracts/css/drag.css';
import { createRoot } from 'react-dom/client';
import { DemoHub, demoOptions, exposeHub } from '@m-control/contracts';
import { App } from './app';

declare const PHONE: boolean;

const options = demoOptions(location.search, PHONE);
const hub = new DemoHub(options.size);
exposeHub(hub);
createRoot(document.getElementById('root')!).render(
  <App hub={hub} options={options} />
);
