import "./globals.css";

export const metadata = {
  title: "AI Gateway Observability",
  description:
    "Live demo of the AI gateway observability pipeline: producer → Kafka → Spark Structured Streaming → MongoDB Atlas.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
