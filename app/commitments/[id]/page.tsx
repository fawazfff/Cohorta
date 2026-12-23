import CommitmentDetailClient from "../../components/CommitmentDetailClient";
export default async function CommitmentPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{code?:string}>}){const {id}=await params;const query=await searchParams;return <CommitmentDetailClient id={id} inviteCode={query.code}/>;}
