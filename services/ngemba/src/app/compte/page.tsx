import { Suspense } from "react";
import { AccountView } from "@/components/account-view";

type Props = { searchParams: Promise<{ lang?: string }> };

export default async function ComptePage({ searchParams }: Props) {
  const sp = await searchParams;
  return (
    <Suspense fallback={null}>
      <AccountView initialLocale={sp.lang} />
    </Suspense>
  );
}
