import {App, ButtonComponent, Plugin, PluginSettingTab, Setting, TextComponent} from 'obsidian';
import {
	Decoration,
	DecorationSet,
	EditorView,
	PluginSpec,
	PluginValue,
	ViewPlugin,
	ViewUpdate,
	WidgetType
} from "@codemirror/view";
import {RangeSetBuilder} from "@codemirror/state";

// Remember to rename these classes and interfaces!

interface CodeMapping {
	id: string;
	regex: string;
	mappedValue: string;
}

interface BaseSettings {
	codeMapping: Array<CodeMapping>;
}

const DEFAULT_SETTINGS: BaseSettings = {
	codeMapping: []
}

let plugin: JiraUtilsPlugin;

export default class JiraUtilsPlugin extends Plugin {
	settings: BaseSettings;

	async onload() {
		console.log('plugin initialized');
		plugin = this;
		await this.loadSettings();

		// this.registerMarkdownPostProcessor((element, context) => {
		// 	const codeblocks = element.findAll('code');
		//
		// 	console.log('post processed', element.findAll('p'));
		// 	for (let codeblock of codeblocks) {
		// 		const text = codeblock.innerText.trim();
		// 		if (text[0] === ':' && text[text.length - 1] === ':') {
		//
		// 			// const emojiEl = codeblock.createSpan({
		// 			// 	text: ALL_EMOJIS[text] ?? text,
		// 			// });
		// 			// codeblock.replaceWith(emojiEl);
		// 		}
		// 	}
		// });

		// This adds a simple command that can be triggered anywhere
		// this.addCommand({
		// 	id: 'open-sample-modal-simple',
		// 	name: 'Open sample modal (simple)',
		// 	callback: () => {
		// 		new SampleModal(this.app).open();
		// 	}
		// });
		// This adds an editor command that can perform some operation on the current editor instance
		// this.addCommand({
		// 	id: 'sample-editor-command',
		// 	name: 'Sample editor command',
		// 	editorCallback: (editor: Editor, _view: MarkdownView) => {
		// 		console.log(editor.getSelection());
		// 		editor.replaceSelection('Sample Editor Command');
		// 	}
		// });
		// This adds a complex command that can check whether the current state of the app allows execution of the command

		// This adds a settings tab so the user can configure various aspects of the plugin
		this.addSettingTab(new BaseSettingTab(this.app, this));


		const pluginSpec: PluginSpec<JiraCodeToLinkPlugin> = {
			decorations: (value: JiraCodeToLinkPlugin) => value.decorations,
		};


		this.registerEditorExtension([
			ViewPlugin.fromClass(
				JiraCodeToLinkPlugin,
				pluginSpec
			),
			// EditorView.baseTheme({
			// 	".jira-link-widget": {
			// 		color: "var(--link-color)",
			// 		textDecoration: "underline",
			// 		cursor: "pointer",
			// 	},
			// }),
		]);
	}

	onunload() {

	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}


class BaseSettingTab extends PluginSettingTab {
	plugin: JiraUtilsPlugin;

	constructor(app: App, plugin: JiraUtilsPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const {containerEl} = this;

		containerEl.empty();
		containerEl.createEl("h3", {text: "Jira code to URL mapping"});

		// Render existing key-value pairs
		for (let record of this.plugin.settings.codeMapping) {
			const {id, regex, mappedValue} = record;
			new Setting(containerEl)
				.addText((keyInput: TextComponent) => {
					keyInput
						.setPlaceholder("Regex that matches code")
						.setValue(regex)
						.onChange(async (newKey) => {
							if (newKey === regex) return;

							record.regex = newKey;
							await this.plugin.saveSettings();
						});
				})
				.addText((valueInput: TextComponent) => {
					valueInput
						.setPlaceholder("URL with {0} placeholder")
						.setValue(mappedValue)
						.onChange(async (newValue) => {
							record.mappedValue = newValue;
							await this.plugin.saveSettings();
						});
				})
				.addButton((btn: ButtonComponent) => {
					btn
						.setButtonText("Delete")
						.setCta()
						.onClick(async () => {
							this.plugin.settings.codeMapping.splice(this.plugin.settings.codeMapping.findIndex(r => r.id === id), 1);
							await this.plugin.saveSettings();
							this.display();
						});
				});
		}

		new Setting(containerEl)
			.setDesc("Allows to define regex pattern that are replaced to links")
			.addButton((btn) => {
				btn
					.setButtonText("Add new mapping")
					.setCta()
					.onClick(async () => {
						this.plugin.settings.codeMapping.push({
							id: (Math.random() * 1000).toString(36),
							regex: '',
							mappedValue: ''
						});
						await this.plugin.saveSettings();
						this.display();
					});
			});
	}
}


export class JiraCodeToLinkWidget extends WidgetType {
	constructor(private from: number, private to: number, private mapping: CodeMapping) {
		super();
	}

	toDOM(view: EditorView): HTMLElement {
		const key = view.state.doc.slice(this.from, this.to).toString();

		let url;
		if (this.mapping.mappedValue.contains('{0}')) {
			url = this.mapping.mappedValue.format(key)
		} else {
			url = this.mapping.mappedValue + key;
		}

		const span = document.createElement('span');
		span.addClass('cm-link')
		const a = span.createEl('a');
		a.innerText = key;
		a.addClass('jira-link-widget')
		a.addClass('cm-underline')
		a.tabIndex = -1
		a.setAttribute('href', url);
		return span;
	}
}


class JiraCodeToLinkPlugin implements PluginValue {
	decorations: DecorationSet;

	constructor(view: EditorView) {
		this.decorations = this.buildDecorations(view);
	}

	update(update: ViewUpdate) {
		if (update.docChanged || update.viewportChanged || update.selectionSet) {
			this.decorations = this.buildDecorations(update.view);
		}
	}


	destroy() {
	}

	buildDecorations(view: EditorView): DecorationSet {
		const builder = new RangeSetBuilder<Decoration>();

		const cursorLine = view.state.doc.lineAt(
			view.state.selection.main.head
		).number;

		for (let {from, to} of view.visibleRanges) {
			let pos = from;

			while (pos <= to) {
				const line = view.state.doc.lineAt(pos);

				if (line.number !== cursorLine) {
					let match;

					for (let mapping of plugin.settings.codeMapping) {
						let regExp = new RegExp(`(^|\\W)(${mapping.regex})(\\W|$)`, 'dg');
						while ((match = regExp.exec(line.text)) !== null) {
							// @ts-ignore
							const indices: [number, number][] = match.indices;
							const start = line.from + indices[2][0];
							const end = line.from + indices[2][1];

							builder.add(
								start,
								end,
								Decoration.replace({
									widget: new JiraCodeToLinkWidget(start, end, mapping),
								})
							);
						}
					}

				}

				pos = line.to + 1;
			}
		}

		return builder.finish();
	}
}
