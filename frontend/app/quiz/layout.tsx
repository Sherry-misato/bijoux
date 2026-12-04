import LegacyComponents from "../components/LegacyComponents";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <LegacyComponents>{children}</LegacyComponents>;
}
