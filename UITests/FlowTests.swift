import XCTest

final class FlowTests: XCTestCase {
    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    @MainActor func testFullFlow() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-uiTesting"]
        app.launch()

        XCTAssertTrue(app.buttons["start-Push"].waitForExistence(timeout: 20))
        shot("1-home")

        // Workout: prefilled weight, type a new one, tick the set, rest timer runs, save.
        app.buttons["start-Push"].tap()
        let weight = app.textFields["weight-0"].firstMatch
        XCTAssertTrue(weight.waitForExistence(timeout: 10))
        XCTAssertEqual(weight.value as? String, "60")
        weight.tap()
        sleep(1)
        weight.typeText("65")
        XCTAssertEqual(weight.value as? String, "65")
        app.buttons["check-0"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["rest-left"].waitForExistence(timeout: 5))
        sleep(1)
        shot("2-workout")
        app.buttons["Finish"].tap()
        XCTAssertTrue(app.buttons["Save workout"].waitForExistence(timeout: 5))
        app.buttons["Save workout"].tap()

        app.tabBars.buttons["History"].tap()
        sleep(1)
        XCTAssertEqual(app.cells.count, 3)
        app.cells.firstMatch.tap()
        XCTAssertTrue(app.staticTexts["65 × 6"].waitForExistence(timeout: 5))
        shot("3-history")

        app.tabBars.buttons["Exercises"].tap()
        let search = app.searchFields.firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        search.typeText("press incline dumbbell")
        sleep(1)
        shot("4-search")
        app.staticTexts["Incline Dumbbell Press"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Possible at"].waitForExistence(timeout: 5)
            || app.staticTexts["POSSIBLE AT"].exists)
        shot("5-exercise")

        app.tabBars.buttons["Workout"].tap()
        app.buttons["New template"].tap()
        let name = app.textFields["template-name"]
        XCTAssertTrue(name.waitForExistence(timeout: 5))
        name.tap()
        name.typeText("Upper A")
        app.buttons["Add exercise"].tap()
        XCTAssertTrue(app.staticTexts["Hammer Curls"].firstMatch.waitForExistence(timeout: 5))
        shot("6-picker")
        app.staticTexts["Hammer Curls"].firstMatch.tap()
        sleep(1)
        shot("7-editor")
        app.buttons["Save"].tap()
        XCTAssertTrue(app.staticTexts["Upper A"].waitForExistence(timeout: 5))

        app.tabBars.buttons["More"].tap()
        sleep(1)
        shot("8-more")
    }
}
