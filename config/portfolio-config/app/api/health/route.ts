import packageJson from "../../../package.json";

export function GET() {
  return Response.json({
    status: "ok",
    service: "portfolio",
    version: packageJson.version,
  });
}
