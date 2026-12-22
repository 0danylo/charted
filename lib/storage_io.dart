import 'dart:io';
import 'package:path_provider/path_provider.dart';

Future<File> get _file async {
  final path = (await getApplicationDocumentsDirectory()).path;
  return File('$path/data.txt');
}

Future<bool> dataExists() async => (await _file).exists();

Future<String> readData() async => (await _file).readAsString();

Future<void> writeData(String contents) async {
  await (await _file).writeAsString(contents);
}

Future<void> appendData(String text) async {
  await (await _file).writeAsString(text, mode: FileMode.append);
}
