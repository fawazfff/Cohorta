import { notFound } from "next/navigation";
import InviteLanding from "../../components/InviteLanding";
export default async function JoinPage({params}:{params:Promise<{code:string}>}){const {code}=await params;if(!/^[0-9a-f]{24,32}$/i.test(code))notFound();return <InviteLanding code={code}/>;}