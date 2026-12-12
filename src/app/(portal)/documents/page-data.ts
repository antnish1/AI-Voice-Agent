import "server-only";
import {requireMembership,canPrepare} from "@/lib/auth";

export async function loadPageData(){const {membership}=await requireMembership();if(!membership)return null;return {dealershipId:membership.dealership_id,canManage:canPrepare(membership.role)};
}
