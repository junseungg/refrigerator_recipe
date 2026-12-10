/** @type {import('next').NextConfig} */
const nextConfig = {
  // next dev 가 AGENTS.md / CLAUDE.md 를 자동으로 만들거나 고치지 않도록 끈다.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
