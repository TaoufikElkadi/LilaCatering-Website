import { redirect } from 'next/navigation';
import { getAdminUser } from '@/lib/admin-auth';
import { getCurrentPrices, getHistory, storeConfigured } from '@/lib/priceStore';
import { menuItems } from '@/data/menuData';
import { DECORATION_IDS, type DecorationId } from '@/lib/decoration';
import { getTranslatedMenuItem, getTranslation } from '@/utils/translations';
import AdminApp from './_components/AdminApp';
import type { AdminLabels } from './_components/model';

export const dynamic = 'force-dynamic';

function labels(): AdminLabels {
  const t = (p: string) => getTranslation('nl', p) as Record<string, unknown> | undefined;
  const collections = (t('menuBuilder.decoration.collections') ?? {}) as Record<string, { name?: string }>;
  const decorations = Object.fromEntries(
    DECORATION_IDS.map((id) => [id, collections[id]?.name ?? id]),
  ) as Record<DecorationId, string>;
  return {
    dishes: menuItems.map((i) => ({
      id: i.id,
      name: getTranslatedMenuItem('nl', i.id)?.name ?? i.name,
      image: i.image,
      category: i.category,
      flatFee: !!i.flatFee,
    })),
    tableExtras: (t('menuBuilder.extras.items') ?? {}) as Record<string, string>,
    teaShows: (t('menuBuilder.extras.teaShows') ?? {}) as Record<string, string>,
    decorations,
  };
}

export default async function AdminPage() {
  const user = await getAdminUser();
  if (!user) redirect('/admin/login');
  const [current, history] = await Promise.all([getCurrentPrices(), getHistory()]);
  return (
    <AdminApp
      user={user}
      initial={current}
      initialHistory={history}
      labels={labels()}
      storeConfigured={storeConfigured()}
    />
  );
}
