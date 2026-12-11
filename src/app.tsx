import { useHashRoute } from "./ui/use-hash-route";
import { useLoadKey, useProvider } from "./ui/use-provider";
import { TripList } from "./ui/trip-list";
import { TripForm } from "./ui/trip-form";
import { TripRewritePage } from "./ui/trip-rewrite-page";
import { BrandForm } from "./ui/brand-form";
import { SettingsPage } from "./ui/settings-page";
import { CreateContentPage } from "./ui/create-content-page";
import { ContentListPage } from "./ui/content-list-page";
import { ReviewScreen } from "./ui/review/review-screen";

const NAV = [
  { href: "#/trips", label: "Trips", section: "trips" },
  { href: "#/content", label: "Content", section: "content" },
  { href: "#/brand", label: "Brand", section: "brand" },
  { href: "#/settings", label: "Settings", section: "settings" },
];

export function App() {
  useLoadKey();
  const provider = useProvider();
  const { parts, query } = useHashRoute();
  const [section = "trips", id, sub] = parts;

  let page;
  if (section === "trips" && id === "new") page = <TripForm key="new" tripId={null} focusField={null} />;
  else if (section === "trips" && id && sub === "rewrite") page = <TripRewritePage tripId={id} />;
  else if (section === "trips" && id) page = <TripForm key={`${id}:${query.get("field")}`} tripId={id} focusField={query.get("field")} />;
  else if (section === "content" && id === "new") page = <CreateContentPage />;
  else if (section === "content" && id) page = <ReviewScreen key={id} contentId={id} />;
  else if (section === "content") page = <ContentListPage />;
  else if (section === "brand") page = <BrandForm />;
  else if (section === "settings") page = <SettingsPage />;
  else page = <TripList />;

  return (
    <>
      <header className="topbar">
        <span className="brand-mark">Trip Voice Writer</span>
        <nav aria-label="Main">
          {NAV.map((n) => (
            <a key={n.href} href={n.href} aria-current={section === n.section ? "page" : undefined}>
              {n.label}
            </a>
          ))}
        </nav>
        {!provider && (
          <a className="key-warning" href="#/settings">
            No API key
          </a>
        )}
      </header>
      <main>{page}</main>
    </>
  );
}
