import { ChatsScreen } from "@/screens/chats/ChatsScreen";
import { ListRoute } from "@/shell/ListRoute";

export default function ChatsRoute() {
  return (
    <ListRoute section="chats">
      <ChatsScreen />
    </ListRoute>
  );
}
