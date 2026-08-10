import { BookingClient } from "@/components/BookingClient";

export default async function BookPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <BookingClient token={token} />;
}
