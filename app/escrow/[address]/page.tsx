import { ReceiptRouteClient } from '@/components/escrowkit/ReceiptRouteClient';

export default async function EscrowReceiptPage({
  params,
}: {
  params: Promise<{ address: string }>;
}) {
  const { address } = await params;
  return <ReceiptRouteClient address={address} />;
}
