import { createApp } from './app.js';
import { loadEnv } from './config/env.js';

const env = loadEnv();
const { app } = createApp(env);

app.listen(env.PORT, () => {
  console.log(
    `[MAGIZH SMART CHIT API] Listening on http://localhost:${env.PORT}${env.APP_BASE_PATH}/api/v1/health (${env.NODE_ENV})`,
  );
});
