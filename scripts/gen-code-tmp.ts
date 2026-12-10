import { totpCode } from "@/lib/totp";
console.log(totpCode(process.argv[2] ?? ""));
