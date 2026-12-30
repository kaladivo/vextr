import { MarketScreen } from "@/screens/market/MarketScreen";
import { SetupPanel } from "@/screens/market/SetupCard";
import { ListRoute } from "@/shell/ListRoute";

export default function MarketRoute() {
  return (
    <ListRoute section="market" panel={<SetupPanel />}>
      <MarketScreen />
    </ListRoute>
  );
}
