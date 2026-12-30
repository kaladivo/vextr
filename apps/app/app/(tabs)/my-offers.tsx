import { MyOffersScreen } from "@/screens/offers/MyOffersScreen";
import { ListRoute } from "@/shell/ListRoute";

export default function MyOffersRoute() {
  return (
    <ListRoute section="my-offers">
      <MyOffersScreen />
    </ListRoute>
  );
}
