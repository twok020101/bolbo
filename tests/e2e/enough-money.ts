import { type FullConfig, request } from '@playwright/test';
import { ADMIN_KEY } from '../../playwright.config.ts';
import type { AdminPage, PotSize } from '../../shared/admin.ts';

/** The limits also hold on this computer, where the money is made up. After three runs in a day it would be gone. */
export default async function enoughMoney({ projects: [project] }: FullConfig) {
  const baseURL = project?.use.baseURL ?? '';
  const owner = await request.newContext({
    baseURL,
    extraHTTPHeaders: { origin: baseURL, 'x-admin-key': ADMIN_KEY },
  });
  const { pots } = (await (await owner.get('/api/admin')).json()) as AdminPage;
  const data: PotSize = { dayCap: 1_000_000, totalCap: 1_000_000 };
  await Promise.all(pots.map(({ id }) => owner.patch(`/api/admin/pots/${id}`, { data })));
  await owner.dispose();
}
