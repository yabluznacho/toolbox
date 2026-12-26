/** @type {import('next').NextConfig} */
const ghPages = process.env.GITHUB_PAGES === "true";
export default {
  reactStrictMode: true,
  ...(ghPages
    ? { output: "export", basePath: "/toolbox", trailingSlash: true, images: { unoptimized: true } }
    : {}),
};
