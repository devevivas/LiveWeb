import { AppRegistry } from 'react-native';
import App from './App';

AppRegistry.registerComponent('LiveWebApp', () => App);

const rootTag = document.getElementById('root');
if (rootTag) {
  AppRegistry.runApplication('LiveWebApp', { rootTag });
}
