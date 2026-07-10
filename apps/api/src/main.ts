import { Logger } from '@nestjs/common';
import { createApp } from './bootstrap';

async function bootstrap(): Promise<void> {
  const app = await createApp();
  const port = Number(process.env.PORT ?? 3000);

  await app.listen(port, '0.0.0.0');
  Logger.log(
    `API listening on http://localhost:${port} (docs at /docs)`,
    'Bootstrap',
  );
}

void bootstrap();
