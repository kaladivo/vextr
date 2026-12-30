import { PeopleScreen } from "@/screens/start-people/people/PeopleScreen";
import { ListRoute } from "@/shell/ListRoute";

export default function PeopleRoute() {
  return (
    <ListRoute section="people">
      <PeopleScreen />
    </ListRoute>
  );
}
