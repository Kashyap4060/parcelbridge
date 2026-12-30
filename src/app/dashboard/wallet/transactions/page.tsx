import { WalletEntries } from '@/components/WalletEntries';
import { PageTitle } from '@/components/parcels';

export default function TransactionsPage() {
  return <div className="mx-auto max-w-3xl"><PageTitle title="Wallet activity" text="Your latest 200 transactions." /><WalletEntries /></div>;
}
