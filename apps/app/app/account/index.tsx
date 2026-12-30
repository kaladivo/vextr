import { AccountScreen } from "@/screens/start-people/account/AccountScreen";
import { MeScreen } from "@/screens/start-people/account/MeScreen";
import { ListRoute } from "@/shell/ListRoute";
import { useRoom } from "@/ui/theme";

/** Next to its list the account opens with its first page. */
export default function AccountRoute() {
  const { isWide } = useRoom();
  if (isWide) return <MeScreen />;
  return (
    <ListRoute section="account">
      <AccountScreen />
    </ListRoute>
  );
}
