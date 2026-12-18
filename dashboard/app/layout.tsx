import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IoT Sensor Dashboard",
  description: "Real-time telemetry from Raspberry Pi sensor nodes via MQTT / AWS IoT",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
