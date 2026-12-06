module.exports = {
  webpack: {
    configure: (webpackConfig) => {
      // 1. Ensure publicPath points to root so script imports don't resolve relatively
      //webpackConfig.output.publicPath = '/';

      // 2. Resolve ESM extension imports fullySpecified issue
      webpackConfig.module.rules.push({
        test: /\.m?js/,
        resolve: {
          fullySpecified: false,
        },
      });

      return webpackConfig;
    },
  },
};