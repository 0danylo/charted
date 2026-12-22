import 'dart:math';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:charted/file_util.dart';
import 'package:charted/graph_card.dart';
import 'package:charted/graph_dialog.dart';
import 'package:charted/storage.dart';
import 'package:charted/style_util.dart';

void main() {
  runApp(const App());
}

class App extends StatelessWidget {
  const App({super.key});

  @override
  Widget build(BuildContext context) {
    return ChangeNotifierProvider(
      create: (context) {
        final state = MainPageState();
        state.loadFile();
        return state;
      },
      child: MaterialApp(
        title: 'Charted',
        theme: ThemeData(
          useMaterial3: true,
          colorScheme: ColorScheme.fromSeed(seedColor: blue),
        ),
        home: const MainPage(),
      ),
    );
  }
}

class MainPage extends StatelessWidget {
  const MainPage({super.key});

  @override
  Widget build(BuildContext context) {
    var appState = context.watch<MainPageState>();

    return Scaffold(
      backgroundColor: darkColor,
      // On wide screens (web, desktop) keep a phone-width column in the middle.
      body: LayoutBuilder(
        builder: (context, constraints) => ListView(
            padding: EdgeInsets.symmetric(
                horizontal: max(0, (constraints.maxWidth - 480) / 2)),
            children: [
              for (var name in appState.names)
                GraphCard(
                  name: name,
                  type: appState.types[name]!,
                  data: appState.data[name]!,
                ),
              getPadding(5),
              Center(
                child: IconButton(
                  onPressed: () => makeGraphDialog(
                      context, appState.names, appState.types, appState.data),
                  style: buttonStyle.copyWith(
                    iconColor: WidgetStateProperty.resolveWith(
                      (states) => Theme.of(context).colorScheme.primary,
                    ),
                  ),
                  icon: const Icon(Icons.add, size: 30),
                ),
              )
            ]),
      ),
    );
  }
}

class MainPageState extends ChangeNotifier {
  List<String> names = List.empty(growable: true);
  Map<String, GraphType> types = {};
  Map<String, Map<DateTime, double>> data = {};

  void notify() {
    notifyListeners();
  }

  loadFile() async {
    if (await dataExists()) {
      var contents = await readFile();
      final graphs = contents.split('\n\n');

      for (var g in graphs.sublist(0, graphs.length - 1)) {
        g = g.split('\n');
        final firstLine = g[0];
        final typeIndex = firstLine.lastIndexOf(' ') + 1;
        final name = firstLine.substring(0, typeIndex - 1);
        final type = firstLine.substring(typeIndex);
        names.add(name);
        types[name] =
            GraphType.values.firstWhere((element) => element.name == type);

        Map<DateTime, double> dataMap = {};
        final dataList = g.sublist(1);

        for (var d in dataList) {
          final data = d.split(' ');
          dataMap[DateTime.fromMillisecondsSinceEpoch(int.parse(data[0]))] =
              double.parse(data[1]);
        }

        data[name] = dataMap;
      }

      notify();
    }
  }
}

makeGraphDialog(context, names, types, data) => showDialog(
    barrierDismissible: true,
    context: context,
    builder: (BuildContext context) {
      return GraphDialog(names, types, data);
    });
