export function homeScreenApp() {
  return (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
}
