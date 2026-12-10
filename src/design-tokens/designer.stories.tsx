import { type DotPath, getByDotSeparatedPath } from "@maykin-ui/client-common";
import type { Meta, StoryObj } from "@storybook/react-vite";
import Color from "color";
import * as React from "react";
import { useEffect, useMemo, useState } from "react";

import { FIXTURE_PRODUCTS } from "../../.storybook/fixtures/products";
import { THEMES, ThemeId, ThemeName } from "../../.storybook/preview";
import {
  Badge,
  Body,
  Button,
  Card,
  Column,
  Form,
  Grid,
  Outline,
  P,
  Tab,
  Tabs,
  Toolbar,
} from "../components";
import BlueSuedeShoes from "../design-tokens/tokens/themes/blue-suede-shoes.json";
import LittleGreenBag from "../design-tokens/tokens/themes/little-green-bag.json";
import PaintItBlack from "../design-tokens/tokens/themes/paint-it-black.json";
import PurpleRain from "../design-tokens/tokens/themes/purple-rain.json";
import { FormField, isPrimitive } from "../lib";
import { ListTemplate } from "../templates";

type Theme = typeof PurpleRain & typeof BlueSuedeShoes & typeof PaintItBlack;

const meta: Meta<typeof ThemeDesigner> = {
  title: "Manual/Theme Designer",
  component: ThemeDesigner,
};

export default meta;
type Story = StoryObj<typeof meta>;

export const ThemeDesignerStory: Story = {
  name: "ThemeDesigner",
  args: {},
  render: (_, { globals }) => {
    const theme = globals.theme as ThemeName | "";
    const themeId: ThemeId = THEMES[theme || "system"];
    const prefersDark = window.matchMedia(
      "(prefers-color-scheme: dark)",
    ).matches;
    const systemTheme: Theme = prefersDark ? PaintItBlack : BlueSuedeShoes;

    switch (themeId) {
      case "blue-suede-shoes":
        return <ThemeDesigner theme={BlueSuedeShoes} />;
      case "little-green-bag":
        return <ThemeDesigner theme={LittleGreenBag} />;
      case "purple-rain":
        return <ThemeDesigner theme={PurpleRain} />;
      case "paint-it-black":
        return <ThemeDesigner theme={PaintItBlack} />;
      case "":
        return <ThemeDesigner theme={systemTheme} />;
      default:
        throw new Error(`Invalid theme: ${theme}`);
    }
  },
};

/** Minimal contrast for colors, matches WCAG AA standard. */
const MIN_CONTRAST = 4.5;

type CSSVariableName = `--${string}`;
type CSSVariableDictionary = Record<CSSVariableName, string>;
type JSON = { [key: string]: string | JSON };

/**
 * The theme designer allows generating theme code.
 */
function ThemeDesigner({ theme }: { theme: Theme }) {
  /**
   * Finds design tokens in `object` recursively.
   *
   * @param object - Object containing design tokens.
   * @param [path=""] - Internal: the path iterating on.
   * @param resultSet - Internal: the results.
   */
  const findRecursiveDesignTokens = (
    object: Record<string | number | symbol, unknown>,
    path: string = "",
    resultSet: CSSVariableDictionary = {},
  ): CSSVariableDictionary => {
    const tokenObject =
      path !== "" ? getByDotSeparatedPath(object, path) : object;

    // This is not a proper design token as it does not contain a "value".
    // Return the current `resultSet`.
    if (isPrimitive(tokenObject) || typeof tokenObject === "undefined") {
      return resultSet;
    }

    // This is a design token, return updated `resultSet`.
    if (Object.hasOwn(tokenObject, "value")) {
      const dashedPath = path.replaceAll(".", "-");
      const cssVariableName: CSSVariableName = `--${dashedPath}`;
      const value = (tokenObject as { value: string }).value;

      // Attempt to create a `Color` for `value`. Fall back to raw value for
      // non-colors.
      try {
        const color = Color(value);
        resultSet[cssVariableName] = color.hex();
      } catch {
        resultSet[cssVariableName] = value;
      }
      return resultSet;
    }

    // This is a branch node, recurse further.
    for (const key of Object.keys(tokenObject)) {
      const newPath = path ? `${path}.${key}` : key;
      resultSet = findRecursiveDesignTokens(object, newPath, resultSet);
    }

    return resultSet;
  };

  const [CSSVariablesState, setCSSVariablesState] =
    useState<CSSVariableDictionary>({});

  useEffect(() => {
    const referenceValues = findRecursiveDesignTokens(theme, "theme");
    setCSSVariablesState(referenceValues);
  }, [theme]);

  const fields = Object.entries(CSSVariablesState).map(([key, value]) => ({
    justify: "stretch",
    name: key,
    label: key,
    value: value,
    type: "color",
  }));

  /**
   * Converts an object containing CSS properties and values into a serialized CSS string.
   *
   * @param {CSSVariableDictionary} data - An object where keys represent CSS properties and values represent corresponding CSS values.
   * @return {string} A string representing the serialized CSS, with each property-value pair joined by a colon and space, and each pair separated by a newline character.
   */
  const serializeCSS = (data: CSSVariableDictionary): string =>
    Object.entries(data)
      .map((entry) => {
        return entry.join(": ");
      })
      .join(";\n");

  /**
   * Serializes a ThemeDesignerFormType object into a nested JSON structure.
   *
   * For a key/value record (`ThemeDesignerFormType`) where:
   *  - `key` is a CSS variable, e.g.: `--root-branch-leaf`
   *  - `value is a CSS value, e.g.: `#FFFF00`
   *
   * Construct a "design tokens" JSON structure, e.g.;
   *
   * {
   *   root: {
   *     branch: {
   *       leaf: {
   *         value: "#FFFF00"
   *       }
   *     }
   *   }
   * }
   *
   * @param theme
   * @param {CSSVariableDictionary} data - The input data object, where keys represent hierarchical paths separated by "--" or "-".
   * @return {Object} A nested JSON object reflecting the hierarchical structure implied by the input keys.
   */
  const serializeJSON = (theme: Theme, data: CSSVariableDictionary): JSON => {
    // The result object to build.
    // This object gets mutated by updates to `current`.
    const result: JSON = {
      _colorScheme: theme._colorScheme,
      _name: theme._name,
    };

    for (const key in data) {
      // Split the CSS variable name in an array of segments; each segment represents
      // either the root, a branch or a leaf in the object tree.
      const parts = key.replace("--", "").split("-");

      // A view on `result` to the current branch.
      // Due to JS' "pass by reference" behavior for objects, mutations are
      // reflected in `result`.
      let current: JSON = result;
      let previous: JSON = {};

      let previousPart = "";

      // Reconstruct the path, one by one.
      let path: DotPath<Theme> = "" as DotPath<Theme>;

      parts.forEach((part, i) => {
        path = `${path}${path ? "." : ""}${part}` as DotPath<Theme>;

        try {
          getByDotSeparatedPath(theme, path);
        } catch {
          part = `${previousPart}-${part}`;
          current = previous;
        }

        const isLast = i === parts.length - 1;
        const type = isLast ? "leaf" : "branch";

        switch (type) {
          case "branch": // The "root" or a "branch" in the object containing nested tokens segments.
            current[part] ??= {}; // Create the object if it doesn't exist yet.
            previous = current;
            current = current[part] as JSON; // Update `current` with new branch of the `result` object.
            break;

          case "leaf": // A "leaf" in the object containing the value object.
            current[part] = { value: data[key as CSSVariableName] };
        }
        previousPart = part;
      });
    }
    return result;
  };

  // Nasty CSS update.
  const root = document.documentElement;
  for (const [key, value] of Object.entries(CSSVariablesState)) {
    root.style.setProperty(key, value);
  }

  const css = useMemo(
    () => serializeCSS(CSSVariablesState),
    [theme, CSSVariablesState],
  );

  const json = useMemo(
    () => JSON.stringify(serializeJSON(theme, CSSVariablesState), null, 2),
    [theme, CSSVariablesState],
  );

  return (
    <Card>
      <Grid gutter={false}>
        <Column span={4}>
          <Tabs>
            <Tab label="Designer">
              <Body>
                <ThemeDesignerForm
                  title="Theme Designer"
                  fields={fields}
                  onValuesChange={setCSSVariablesState}
                />
              </Body>
            </Tab>
            <Tab label="CSS">
              <Toolbar align="end" variant="alt">
                <Button
                  variant="primary"
                  onClick={() => navigator.clipboard.writeText(css)}
                >
                  Copy
                </Button>
              </Toolbar>
              <Body>
                <P as="div">
                  <pre>{css}</pre>
                </P>
              </Body>
            </Tab>
            <Tab label="JSON">
              <Toolbar align="end" variant="alt">
                <Button
                  variant="primary"
                  onClick={() => navigator.clipboard.writeText(json)}
                >
                  Copy
                </Button>
              </Toolbar>
              <Body>
                <P as="div">
                  <pre>{json}</pre>
                </P>
              </Body>
            </Tab>
          </Tabs>
        </Column>
        <Column span={8}>
          <Toolbar sticky="top" pad={false}>
            <ThemeDesignerPreview />
          </Toolbar>
        </Column>
      </Grid>
    </Card>
  );
}

/**
 * The color picker form.
 * @param title
 * @param fields
 * @param onValuesChange
 */
function ThemeDesignerForm<T extends FormField & { name: string }>({
  title,
  fields,
  onValuesChange,
}: {
  title: string;
  fields: T[];
  onValuesChange: (values: CSSVariableDictionary) => void;
}) {
  /**
   * Retrieves the contrast version of a given field, if applicable.
   *
   * @param {T} field - The field object being evaluated to determine its contrast equivalent.
   *                     The object must include a `name` property.
   * @returns {T|void} - Returns the contrast field object if found, or `void` if no match exists
   *                     or the field itself is a contrast field.
   */
  const getContrastField = (field: T): T | void => {
    const states = ["default", "hover", "pressed", "active"];

    // This is the contrast field, cannot reverse into one of multiple state fields.
    if (field.name.includes("contrast")) {
      return;
    }

    // This is a state field, find the contrast field.
    const matchedState = states.find((state) => field.name.match(state));
    if (matchedState) {
      const contrastFieldName = field.name.replace(matchedState, "contrast");
      return fields.find((field) => field.name === contrastFieldName);
    }

    // This isa foreground field, find the background field.
    if (field.name.match("foreground")) {
      const contrastFieldName = field.name.replace(
        /foreground.*/,
        "background",
      );

      return fields.find((field) => field.name === contrastFieldName);
    }

    // This isa background field, find the foreground field.
    if (field.name.match("background")) {
      const contrastFieldName = field.name.replace(
        /background.*/,
        "foreground",
      );

      return fields.find((field) => field.name === contrastFieldName);
    }
  };

  /**
   * Validates the input data from the Theme Designer form and checks for contrast ratio compliance.
   *
   * This function updates the state with the provided data, filters out entries related to contrast,
   * and iterates over the remaining entries to perform validation checks. If a contrast field exists
   * for a given field and the contrast ratio between the field's value and the contrast field's value
   * is below the threshold, an error message is added to the validation result for that field.
   *
   * @param {CSSVariableDictionary} data - The form data object containing field names and values.
   * @returns {Object} An object representing validation errors, where each key is a field name and
   *                   its value is an array of error messages for the respective field.
   */
  const validate = (
    data: CSSVariableDictionary,
  ): Record<CSSVariableName, string[]> => {
    onValuesChange(data);
    const entries = Object.entries(data);
    const stateEntries = entries.filter(([k]) => !k.match("contrast"));

    return stateEntries.reduce((acc, [fieldName, value]) => {
      const field = fields.find((field) => field.name === fieldName);
      const contrastFieldName = field && getContrastField(field)?.name;
      const contrastFieldValue =
        contrastFieldName && data[contrastFieldName as CSSVariableName];

      if (!contrastFieldValue) return acc;

      const contrast = getContrast(value, contrastFieldValue);
      if (contrast >= MIN_CONTRAST) return acc;

      return {
        ...acc,
        [fieldName]: [
          `Contrast of ${contrast.toFixed(2)} too low compared to ${contrastFieldName}!`,
        ],
      };
    }, {});
  };

  /**
   * Calculates the (WCAG) contrast using the `color` library.
   * @param a - The first color.
   * @param b - The second color.
   */
  const getContrast = (a: string, b: string): number => {
    const colorA = Color(a);
    const colorB = Color(b);
    return colorA.contrast(colorB);
  };

  return (
    <Form<CSSVariableDictionary>
      title={title}
      fields={fields}
      showActions={false}
      showRequiredIndicator={false}
      showRequiredExplanation={false}
      validate={validate}
      validateOnChange={true}
    />
  );
}

/**
 * Preview component.
 */
const ThemeDesignerPreview = () => (
  <ListTemplate
    breadcrumbItems={[
      { label: "Home", href: "/" },
      { label: "Templates", href: "#" },
      { label: "List template", href: "#" },
    ]}
    dataGridProps={{ objectList: FIXTURE_PRODUCTS }}
    primaryNavigationItems={[
      {
        children: <Outline.HomeIcon />,
        componentType: "button",
        title: "Home",
      },
      "spacer",
      {
        children: <Outline.CogIcon />,
        componentType: "button",
        title: "Instellingen",
      },
      {
        children: <Outline.ArrowRightOnRectangleIcon />,
        componentType: "button",
        title: "Uitloggen",
      },
    ]}
    secondaryNavigationItems={[
      <Badge key="badge">In bewerking</Badge>,
      "spacer",
      {
        children: (
          <>
            <Outline.CloudArrowUpIcon />
            Tussentijds Opslaan
          </>
        ),
        componentType: "button",
        pad: "h",
        variant: "transparent",
        wrap: false,
      },
      {
        children: (
          <>
            <Outline.CheckIcon />
            Opslaan en afsluiten
          </>
        ),
        componentType: "button",
        pad: "h",
        variant: "primary",
        wrap: false,
      },
    ]}
    sidebarItems={[
      {
        active: true,
        align: "space-between",
        children: (
          <>
            Lorem ipsum<Badge variant="success">Verwerkt</Badge>
          </>
        ),
        componentType: "button",
        justify: true,
        variant: "transparent",
      },
      {
        align: "space-between",
        children: (
          <>
            Dolor<Badge variant="warning">In behandeling</Badge>
          </>
        ),
        componentType: "button",
        justify: true,
        variant: "transparent",
      },
      {
        align: "space-between",
        children: (
          <>
            Sit<Badge variant="danger">Actie vereist</Badge>
          </>
        ),
        componentType: "button",
        justify: true,
        variant: "transparent",
      },
      {
        align: "space-between",
        children: (
          <>
            Amet<Badge variant="warning">In behandeling</Badge>
          </>
        ),
        justify: true,
        variant: "transparent",
        componentType: "button",
      },
    ]}
  />
);
