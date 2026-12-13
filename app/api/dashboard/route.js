import { getSessionUser } from "../../../lib/auth";
import { getDashboardData } from "../../../lib/queries";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const data = await getDashboardData();
    return Response.json(data);
  } catch {
    return Response.json(
      { error: "Could not load dashboard data. Check MONGODB_URI in .env.local." },
      { status: 500 }
    );
  }
}
